# Rail: calmer controls, one fixed Main, one All

28 December 2026. Status: **Greg said yes to stage 1 on 28 December.** Stages 2 to 4 are asked for one by one. Plan: `docs/superpowers/plans/2026-12-28-smooth-controls-stage-1.md`.

Try-out page (throwaway; it runs the app's own picture engine and settings): `work/ui-directions/modern/index.html`. Tabs: Today and Rail. Greg chose **Rail** on 28 December.

## What Greg asked for

- The controls feel "funky" and the sliders "mehing". Make them smoother, nicer, more enjoyable.
- Reduce or combine settings. Perhaps a simple and an advanced mode, "but not too simple".
- The calm old-school feel stays, but more modern: "more Ableton", "Bitwig-esque".
- "Make sure I'm not losing too many parameters."
- "Go with Rail, finish the plan."
- "When it's compacting the parameters, it should be smart and keep the ones that do the most change to the effect." So every setting was measured (see *Which settings stay*).

Earlier wishes that still hold: the settings run along the foot of every screen; no dead space; no second toolbar; nothing appears over a bar on hover; colour only says which device; no slider adds, removes or moves a control; pressing never jumps; the look must not feel AI-made.

## What is wrong today (measured on build 1122)

| Finding | Number |
|---|---|
| The whole range of a slider is about 125 px of hand movement, and it changes with the bar's width | 1 px is nearly 1% |
| Double-click goes to a general number, not the one the instrument starts with | 143 settings on 24 instruments |
| Main refills itself: every changed setting comes back into it | Sculpture shows 29 of 45, then all 45 with a look on |
| Opening All makes the picture smaller | 15 instruments |
| Settings on screen without opening anything, all 45 instruments, counted in the real app | 629 of 1,525 beside two effects; 1,084 with no effect at 1512 wide, 875 at 1280 |
| Opening one instrument wide shows Main, which is nearly everything | 1,377 of 1,525 |
| Drag speed | 8.3 ms a frame typical, 16.7 at worst. Not the problem |

Also: the grey fill ends behind the words; a two-way setting at 0 looks empty; numbers mix scales (0.34, 1.65, 64, 300).

## Ways to do it

| | What it is | Why, why not |
|---|---|---|
| **A. A fixed Main and one All (chosen)** | Main is a fixed page for each instrument, chosen by how much each setting changes the picture; All adds the rest beside it | Already half there in the app, and nothing is lost. The lists need upkeep |
| B. A Simple/Advanced switch for the app | One mode for everything | A mode to forget you are in during a show |
| C. Delete settings | Truly fewer | Breaks saved shows, looks, sound links and MIDI dials |

Studies of menus point the same way: people want unused functions out of the way, not taken away, and a menu that stays put is faster than one that rearranges itself.

## The rack, left to right

```
┌─────────┬─┬───────┬───────┬───────┬───────┬───────┬─┬───────┬─┬─┬──┬─┐
│ 8 dials │r│ Shape │Motion │ Light │Colour │picture│r│effect │r│r│ +│L│
└─────────┴─┴───────┴───────┴───────┴───────┴───────┴─┴───────┴─┴─┴──┴─┘
   276 px  28  all columns have one width            28         folded 40 28
```

244 px high, always. The picture above never changes size.

### Dials
- A 28 px row says whose dials these are and holds **Assign**. Below: eight knobs, name above, number below. Foot: A, B, C, D, Store, Random. They always play the selected device; clicking a device selects it.
- **Assign** turns into **Done**, with **Reset dials** beside it, and opens the device's All. Each knob shows its number, 1 to 8. A setting that sits on a dial shows that dial's number in place of its value. Press a knob, then press a setting: it goes on that dial. A dial can still hold several settings; pressing one that is already on it selects it.
- While assigning, the foot holds the selected setting's From, To, Reverse and Take off. This replaces the panel that opens beside the dials today, so nothing moves.

### Rail
- 28 px wide, name reading upwards. From the top: light (on or off), name, All, ⋯, S (solo). The instrument has no light and no S, as today.
- Click the name to fold or open an effect; drag it to move the effect along the chain. Alt+arrows and Delete keep working.
- ⋯, or a right-click on the rail, opens the menu that exists today: Swap, Vary, Back to usual, Move left, Move right, Copy, Paste, Remove. The seldom-used buttons leave the title bar for this menu.
- A **folded effect** is its rail: light, name, an upright amount you can drag, its number, S. Double-click goes between 0 and its usual amount. Colour, Tone and Colour balance have no amount.

### Instrument
- Main (below), then its picture if it has one.
- The palette stands on top of Colour. A press opens the palettes, with Edit colours at the end.

### Effects
- One layout for all 43: a big Amount knob with the **four settings that change the picture most** under it, then a second column with the next six. Without an amount: six and six. The rest is behind the effect's own All. With both columns, 30 of the 43 show everything.
- When room is short an effect first loses its second column, and only then folds to a rail. The first column is the same at both widths, so nothing moves in it. All's number counts what the second column held.
- **LED wall, Characters and Tiles become one device, Mosaic**, with the type as a menu at the top. They stay three effects underneath, so saved files, links and dials do not change. An old show with two of them on keeps two Mosaic devices.
- Not joined: Warp with Liquid and Luma Warp, or Colour with Tone and Colour balance. They work at different places in the chain, so joining them could change saved shows.
- The **Colour** effect appears only when you add it from the library, or when a file already lists it. Its settings also stand on the instrument, so nothing is out of reach and no slider adds a device.

### + and Layer
- The narrow column at the end: + (add an effect), the eye (hold to see it without effects), ⋯ (all effects).
- Layer is a rail. It opens as one column with Transform and Opacity, and has its own All for Mix, Mask and Output, like any device. Copy and Delete layer move to its ⋯.

## Main

- Four columns, always in this order: **Shape, Motion, Light & detail, Colour**. Up to six places; in Colour five and the palette.
- Which settings: see *Which settings stay*. Two kinds of pair share a place: left-right with up-down (Eye ↔ ↕), and an amount with its count (Pulse 25 ×2).
- Settings on screen without opening anything, all 45 instruments on a fresh layer:

  | Window | Today, two effects | Rail | Today, no effect | Rail |
  |---|---|---|---|---|
  | 1512 | 629 | **1,033** | 1,084 | **1,366** |
  | 1280 | 629 | **1,033** | 875 | **1,209** |

  Where Rail shows fewer: with no effect at 1512, Sound Tunnel (27 to 25) and Arabesque (26 to 25). With two effects, nowhere.
- What takes more clicks: today one click on +N opens nearly all of an instrument's settings (1,377). On Rail one click on All opens every one, 1,525, but Main itself holds 11 to 25. So a setting outside Main is one click away, and with many settings also a scroll. The lists stand at the end.
- **Main never changes because of a slider, a dial, Random or a sound link.** Only two things change it: your hand (Keep, Take out, Assign), and a menu or look that switches the instrument to another mode.
- Your hand: right-click, **Keep in Main** or **Take out of Main**. A full Main says so and asks you to take one out. Remembered for each instrument on this computer, not in the show file. A setting on a dial cannot be taken out.
- Assign: a setting put on a dial comes into Main when you press Done, not before, so nothing moves while you assign. It takes an empty place in its column, else the last place there without a dial; what stood there goes to All. Reset dials brings the usual Main back.
- Another mode: 133 of the 442 built-in looks change which settings exist. Then:
  1. The places whose settings exist stay as they are.
  2. A dial's setting is always in Main. If its column is full it takes the last place there without a dial.
  3. Empty places go to the settings only this mode has, the strongest first, then to others of the same column. Shape may run on into Light & detail. Nothing goes in a column it does not belong to; a place may stay empty.
  4. Three modes that replace most settings have a list of their own (at the end).

The rule is written and tried: `work/ui-directions/modern/main-rule.ts`.

## Which settings stay

Every setting of the 45 instruments (1,678) and 42 effects (388) was moved through its range in the app's own picture engine, and the picture compared with the one before. Instruments: on their start and several looks. Effects: on five different pictures, as added and varied, in a small picture and in one three times as large, because fine patterns such as print dots vanish in the small one. Both sizes gave nearly the same order.

One number for each setting, 0 to 100, from three things: how much of the picture changes, how strongly the sharpest parts change (sparks, edges), and how different it looks as a whole (light, colour, detail, direction).

**Effects.** First the type menu, if there is one. Then the strongest. A setting that stands on a dial today gets a quarter extra, so near-equals stay. Rates count half, because a rate does nothing without its amount. The first column now holds 96% of the most that four settings could change; the first four in today's order hold 75%. Prism dome came into the app after the page was made; it was measured the same way on 28 December. Three choices by hand: Feedback keeps Zoom, Rotation, Hold brightness and Window (rotation shows little until echoes are held, then it is a swirl); Print keeps Size; Characters keep Size.

**Instruments.** The lists were already near: 82% of the most they could hold. A waiting setting takes the place of a weak one in the same column when it is at least 1.25 times as strong and 8 points stronger. That gave 34 changes and 84%. For example: Rings gets Breath reach and Tear for Wobble size and Prism angle; Feedback Glitch gets Fade for Box rounding; Voxels gets Room width for Detail; Fractal gets Neon for Relief; Surface gets Threads for Softness and its centre for Roundness.

The rest up to 100% is on purpose:
- Most of it is Pattern scale, Direction, Field stretch, Field twist and Domain warp. They move everything on any instrument, so they would win everywhere and make all Mains alike. They stay under General, unless an instrument has no size of its own.
- Always kept, whatever they score: settings on a dial, the first menu, speeds and counts, Saturation, Hue shift and Exposure, and settings that never moved in the test because they need sound or another setting first (Iris's Veins, Medusa's Rise, Smoke Cloud's Audio response).
- Living Ink, Liquid Light, Morphogen and Kaleidoscope keep my hand-picked lists: they run differently every time, so the numbers are not reliable there. So do the three modes with their own list.
- Never offered: limits and picture quality (Safety, Render quality, Safe margin).

The order is **a fixed list in the app**. It is not measured while you play, and nothing rearranges itself. Scores: `work/ui-directions/modern/strength.json`; effects: `fx-lists.txt`; instruments: `main-lists.txt`.

What a measurement can't tell: what you like, what a room full of people responds to, and how it looks on a projector.

## All

- **Changed on Greg's word, 28 December: no more "All +16".** The button is an arrow (») that turns round when everything is open. How many settings wait is in its tooltip; a small dot on it says that one of those is changed, moves or is linked. This document still calls it All.
- **Changed on Greg's word, 29 December: with everything open, everything is on screen and nothing scrolls.** In this order, as little of it as is enough: the settings that wait go under the columns that are there; the instrument folds for an effect; the rack grows a row at a time, to eight; the dials give their room, to ten; the device has the rack to itself. All of it comes back when it is closed. While dials are being assigned they stay. Only in the smallest window (960 × 640) do a few of the largest instruments still run on. The rule is `wholeRoom` in `src/rack/room.ts`; check with `node scripts/verify-rail.mjs whole` and `node scripts/verify-whole-screens.mjs camera|map`. What is below about scrolling, and about the rack always being 244 px high, is from before.
- Every device with more to show, settings or a picture, has an **All** button on its rail, with the number waiting: +16. The number takes the device's colour when one of those is changed, moves or is linked. No All where nothing waits.
- Main stays exactly where it is. The other effects fold and the rest opens to the right in named groups, the group with the strongest setting first. What most instruments share comes last, under **General**.
- It scrolls sideways, with the wheel too. The last column in view is cut through and fades when more follow.
- Everything fits without scrolling on 32 of 45 instruments at 1512 wide with two effects (30 with six, 38 with none), and on 20 at 1280 (10 with six).
- **Options**, the last column, holds what is not a slider: seed, background colour, checkboxes, the Kaleidoscope's image and echo, Orbital's look cues and locks, foil material, surface influence, sound slots, Super 8's extras. Limits (Moiré and Fluted Glass flicker safety) are shown there and when you hover over the setting they limit.
- The picture stands after Options, so it is always reachable.

## Sharing the room

All columns in the rack have one width. When something changes, this happens in order:

1. Dials, rails, + and Main always stay. Rails cost 28 px each.
2. Effects open **with one column**, the last one you opened first, as long as every column keeps **132 px**. One that doesn't fit stays a rail. Opening another folds the one you used longest ago. Layer counts as one of these.
3. Then they get their second column, in the same order and with the same 132 px.
4. The instrument's picture comes in if columns keep 132 px. It goes before an effect loses anything.
5. If columns keep **140 px**: columns of the settings behind All, and the +number drops by as many. Then pictures of open effects (Colour, Tone, Glow, Key, Mirror, Feedback). Where those don't fit they are behind that effect's All.
6. What is left widens the columns, so the rack ends at the window's edge.

| Window | Mirror and Mosaic | Six effects |
|---|---|---|
| 1280 | both open with one column, 139 px | one open, 141 |
| 1512 | both open in full, 152 (133 with a picture) | three open with one column, 134 |
| 1920 | both open in full, and more settings, 147 | all six open with one column, 134 |

Before this rule it was one, two and four open with six effects at most, and one of the two at 1280.

If even the rails don't fit (12 or more effects at 1280), the effects part scrolls sideways; dials and Main stay.

## Sliders

- Name and number on one line, a thin track with a handle under them. No box round each. The row is 34 px high and all of it can be dragged.
- 240 px of movement is the whole range on every slider, whatever its width; 200 px up or down on a knob, 140 px on a folded effect's upright amount. Shift is ten times finer. Pressing changes nothing. The pointer hides while you hold it.
- It rests for 5 px on its usual value when you pass. Double-click goes there. Esc while dragging undoes the drag. One drag is one undo step.
- Two-way settings grow from their middle, where there is a small mark.
- **Usual** means one thing everywhere (sliders, dials, marks, All's colour): the value the look gave, or, without a look, the value the instrument starts with. For an effect: the value the library adds it with. The layer gets one small optional field that holds the look's values that differ from the start. Older show files have none and use the start.
- **Moving by itself**: a wave beside the number, the stretch it covers drawn on the track, the handle travelling along it. The number stays still: it is the value you set. Its dial shows the same stretch. **Linked to sound**: the same with a small level mark. Dragging moves the whole stretch.
- The right-click menu: Back to usual, Animate, Link to sound, Put on a dial, Keep in or Take out of Main. The editor for a movement or link opens above its device, as today.
- **100 is a full bar.** Two-way settings run from -100 to 100. Only counts (6), angles (45°), repeats in a loop (×2) and Layer's size (100%) read as what they are. Typing uses the same units. Saved values do not change.

## The look

- Neutral dark panels. No solid title bars, no box round a setting, no floating cards. Corners 4 px.
- The device's colour is in its light, dial arcs, slider fills and the number you hold. **My call:** Greg was shown coloured and grey fills and did not choose. The grey settings of 28 December came with boxes and title bars in colour; without those, coloured fills say which device you are on. One line in the stylesheet turns them grey.
- Hanken Grotesk. Settings 12 px, dial names 11 px and nothing smaller. Names at least 4.5:1 against the panel. Everything you press is at least 28 px.
- About 70 long names get shorter ones; the full name shows on hover.
- **Built 28 December, on Greg's word.** A device slides open or shut in 220 ms (`glide.ts`, `rail.css`): its settings fade while its edge closes over them, the others make room at the same time, and a press halfway turns it round from where it is. Only a hand on the rack does this: another layer, shape, screen or window size takes its place at once. Off when the Mac asks for less motion. A to D and Random gliding for 0.6 s is not built.

## The other screens

Camera, Map and Perform use the same bars and rack, so they change too:

- **Camera** and **Map**: the same rails, sliders and dials. Their panels keep their own groups; they get no new Main lists.
- **Perform**: the same slider look. Its upright faders and the master keep their own travel.
- **Meridian** keeps its own list and gets the look. Image has five settings and shows them all.
- The timeline is left alone.

## MIDImix

- Top row: the eight dials. Middle row: the next eight settings of Main, in reading order, so you see what you turn. Bottom row: the amounts of the first eight effects, open or folded.
- Menus and counts with few steps are skipped in the middle row, as today. Pickup stays as it is.
- The middle row will hold other settings than now on many instruments.

## Nothing is deleted

No setting, look, effect, saved value or MIDI dial goes away. Not joined into one: Exposure and the instrument's own Light, which do nearly the same on about 11 instruments. They stay two settings, because joining them could change saved shows.

## Stages

Each is usable alone and Greg looks at it before the next one. Work happens on the branch `smooth-controls`. Merging, pushing and installing are asked for separately.

1. **Create on Rail.** Rails, Main, All, the room rule, pictures, folded amounts, Assign, marks, slider feel, usual, numbers, short names, MIDImix middle row. These need each other, so they come together. Camera, Map and Perform keep their look; only the 240 px travel and the numbers reach them.
2. **Mosaic.** Until then LED wall, Characters and Tiles stand as three effects in the new look. The pictures already show Mosaic.
3. **Camera, Map and Perform on Rail.** Best not merged into main before this one, so the screens match.
4. **Movement**: the 180 ms slide, and A to D and Random gliding for 0.6 s in place of a jump (an extra Greg can refuse).

## Where it reaches in the code

| File | Change |
|---|---|
| `src/rack/main-settings.ts` | The hidden lists become the Main lists, by setting key, with the mode rule |
| `src/rack/effect-settings.ts` (new) | Each effect's two columns, by setting key |
| `src/rack/layout.ts` | The room rule, pure and tested |
| `src/rack/knobs.ts` | Middle row follows Main; Colour device only from the library or the file |
| `src/rack/groups.ts` | General; short names |
| `src/ui/rack/Device.tsx`, `DeviceRack.tsx`, `DialBox.tsx`, `RackDial.tsx`, `FaceView.tsx` | Rails, columns, All, dial header, Assign in the foot, pictures one column wide |
| `src/ui/rack/rack-store.ts` | Kept and taken out, stored beside the dials; which effects are open, for this session only |
| `src/ui/LayerControls.tsx` | `Parameter`: track, marks, usual; the parts that are not sliders go to Options |
| `src/ui/slider-grab.ts` | 240 px, rest on usual, Esc |
| `src/ui/finish-rack.ts` | Mosaic's type menu uses `swapFinishEffect` |
| `src/ui/shell/rack.css`, `bars.css` | The look |
| `src/ui/rack/PanelDevice.tsx`, `LiveLookControls.tsx`, `MapRack.tsx` | Stage 3 |
| `src/core/project.ts` and the show file | The optional usual field, checked when a file is read |

"Usual" replaces `d.default` in `LayerControls.tsx` (reset), `DialBox.tsx` (reset) and `Device.tsx` (what counts as changed). All three must change together.

## Checks

Stage 1, as tests:
- Every Main list names real settings, holds every dial, and has at most six in a column. Every effect list names real settings, once, four and six at most.
- In all 442 looks and 45 starts, Main plus All holds every setting once, and All's number is right.
- No slider value changes which settings Main shows.
- A fresh instrument, with or without a look, shows nothing as changed, and double-click changes nothing on it.
- The room rule: 0, 2, 6 and 13 effects at 1280, 1512 and 1920, with and without a picture. An effect's first column is the same with one column, two and All.
- 240 px, Shift, rest point, Esc, one undo step for each drag.
- An old show file opens with the same picture and the same effects; with the new field it opens in the old way when the field is damaged.

In the running app, every stage:
- Every instrument at 1280×720 and 1512×900: no cut names, nothing outside the rack, picture the same size with All open.
- With a show playing: drag speed measured again, no slower than now; no control moves while a sound link or movement runs.
- The existing suites `rack`, `shell`, `map`, `ui`, `midi-follow`; the MIDImix pickup tests after the middle row changes.

## What the page has shown so far

In Chrome, at 1512×900 and 1280×720, with none, two and six effects, Main and All:
- All 45 instruments: nothing outside the rack, Main never moves, the picture never resizes, no dial name cut. Two names are cut by a few pixels with six effects at 1512 (Light on Living Ink, Width on Chroma Blocks). Some long menu choices are shortened with dots.
- All 442 looks and 45 starts: 16,493 settings, each reached once; every dial's setting in Main.
- All 42 effects, with one column and with two: every setting reached, All's number right, the first column the same.
- By hand: 24 px moves 10%, pressing does not jump, Esc undoes, reset, keep and take out, scrolling to the end, Mosaic's type menu, dials.

On the page only drawn: solo, A to D, Store, +, the eye, From/To/Reverse, Swap, Copy, dragging a rail, Options, Layer's All. A dial moves a setting into Main at once there, not on Done. The linked setting follows a made-up beat.

**Not tested: a real MIDImix, a projector, a running show.**

## Risks

- A setting you use a lot may be missing from Main. The lists come from measuring the picture, plus my judgement where that fails, not from watching you play. Keep in Main is the way out, and any list can change.
- Stage 1 replaces most of Create's rack at once. It stays on its own branch and is tried in a test copy first.
- 34 px rows mean six settings in a column; today it is up to eight.

## Main for each instrument

"Name = a + b" is a pair in one place.

| Instrument | All | Main | Shape | Motion | Light & detail | Colour, under the palette |
|---|---|---|---|---|---|---|
| Living Ink | 43 | 24 | Growth family, Flow distortion, Seed coverage, Field stretch, Direction, Pattern scale | Pigment motion, Motion amount, Organic motion, Delay spread, Flow direction, Cycles per loop | Pigment amount, Pigment relief, Edge pigment, Pigment softness, Light=Light angle + Light elevation, Field background | Saturation, Hue shift, Exposure, Colour by age, Pigment carry |
| Kinetic Relief | 38 | 23 | Relief construction, Piece density, Panel sizes, Relief depth, Pattern scale, Perspective | Hinge opening, Opening variation, Panel move, Wave pattern, Travelling bands, Cycles per loop | Light behind, Light angle, Row stagger, Joint spacing, Hinge axis, Piece bevel | Colour spread, Saturation, Hue shift, Exposure, Palette light |
| Resonant Sand | 44 | 24 | Modes=Horizontal mode + Vertical mode, Modal blend, Circular modes, Harmonic detail, Pattern scale, Field stretch | Mode score, Snap time, Ripples, Motion amount, Domain warp, Cycles per loop | Nodal width, Scatter, Plate light, Plate fill, Nodal softness, Lit sand | Saturation, Hue shift, Exposure, Colour travel, Field background |
| Texture Cuts | 11 | 11 | Texture set, Pattern scale, Direction, Field background | Cuts per loop, Motion amount, Motion phase, Cycles per loop | – | Saturation, Hue shift, Exposure |
| Feedback Glitch | 33 | 25 | Picture, Box size, Fade, Lens, Vanish=Vanishing point X + Vanishing point Y, Block breakup | Tunnel speed, Tilt=Tilt X + Tilt Y, Picture changes per loop, Motion amount, Wobble, Cycles per loop | Glitch events, Streaks, Melt, Pixel size, Contrast push, RGB split | Colour crush, Hue shift, Colour drift, Saturation, Exposure |
| Prism Rings | 40 | 24 | Spacing, Sparse, Dense, Line weight, Centre=Centre X + Centre Y, Pattern scale | Breath, Flow, Wobble, Breath reach, Prism spin, Cycles per loop | Weight drift, Prism, Prism patches, Tear, Edge softness, Contrast | Colour, Hue shift, Paper level, Saturation, Exposure |
| Fluted Glass | 39 | 23 | Behind the glass, Flute width, Bend, Pane split, Window, Pattern scale | Flow, Swirl, Breath, Motion amount, Sway, Cycles per loop | Detail, Spread, Real glass, Highlight, Rainbow edge, Shadow | Colour drift, Hue shift, Rib tint, Saturation, Exposure |
| Sound Tunnel | 31 | 21 | View, Folds, Hole, Spacing, Discs, Tilt | Sound response, Fly in, Ripple, Travel, Swing, Journey | Dot density, Dot size, Light, Grain, Haze, Lens blur | Hue shift, Saturation, Exposure |
| Louvre Totem | 29 | 23 | Figure, Figure size, Copies, Slats, Slat lens, Pattern scale | Slat slip, Turns, Sweep, Bob, Motion amount, Cycles per loop | Slat bow, Fuse, Rim, Slat edge, Exposure, Field background | Slat colour step, Colour bands, Colour cycles, Hue shift, Saturation |
| Wave Strands | 29 | 23 | Strands, Rows, Bend, Curve, Carry, Pattern scale | Swing, Climb, Twinkle, Light wave, Motion amount, Cycles per loop | Roundness, Edge light, Shadow, Contrast, Glint, Light wave angle | Colour spread, Hue shift, Saturation, Exposure, Field background |
| Lens Lantern | 30 | 23 | Shape, Size, Copies, Lenses, Lens power, Pattern scale | Rise, Breath, Stagger, Motion amount, Roll, Cycles per loop | Light bands, Back glass, Uneven glass, Heat, Glow, Band edge | Prism, Hue shift, Saturation, Exposure, Field background |
| Agate | 27 | 21 | View, Rings, Ring width, Wobble, Lobes, Eyes | Flow, Churn, Motion amount, Motion phase, Domain warp, Cycles per loop | Finish, Mottle, Grain, Rim glow, Rim size, Field background | Hue shift, Saturation, Exposure |
| Dot Lattice | 27 | 22 | Relief, Dots, Dot size, Fold, Unlit dots, Pattern scale | Turn, Wander, Pulses, Motion amount, Motion phase, Cycles per loop | Light bands, Dot softness, Glow, Contrast, Exposure, Field background | Colour split, Colour lag, Hue shift, Saturation |
| Chroma Blocks | 40 | 25 | Layout, Pattern scale, Width=Block width + Rows, Height, Floor, Uneven | Slide, Recompose, Pulse=Pulse + Pulses, Rows move, Travel, Cycles per loop | Melt, Detail, Solid, Light, Lines, Gaps | Spectrum, Hue shift, Colour trips, Fringe, Saturation |
| Strata | 37 | 23 | Form, Shape, Density, Line width, Angle, Pivot | Turn, Colour flow, Push, Nod, Motion amount, Cycles per loop | Light, Rim light, Fill, Shade, Black level, Exposure | Colour spread, Hue shift, Colours, Ground, Saturation |
| Moiré | 30 | 23 | Grating, Density, Weight, Detune, Offset, Pattern scale | Swell, Slide, Orbit, Motion amount, Motion phase, Cycles per loop | Rulings, Shine, Ghost lines, Softness, Exposure, Field background | Colour bands, Colour cycles, Edge colour, Hue shift, Fringe colour |
| Solid Light | 36 | 25 | Light, Lamps, Count, Spread, Distance, View=Side view + Height view | Swing, Chase=Chase + Chases, Spin, Smoke drift, Motion amount, Cycles per loop | Thickness, Opening, Slits, Power, Smoke, Reach | Colour spread, Colour cycles, Hue shift, Saturation, Exposure |
| Cathedral | 40 | 24 | Arch, Width, Bay length, View, Eye=Sideways + Eye height, Bend | Travel, Light wave, Sway, Waves, Wave speed, Cycles per loop | Hidden light, Stained glass, Arch depth, Mist, Floor, Recess | Colour spread, Colour cycles, Hue shift, Saturation, Exposure |
| Fracture | 28 | 24 | Break, Pieces, Thickness, Hit=Strike across + Strike height, Cracks, Pattern scale | Movement, Force, Tumble, Stagger, Repeats, Cycles per loop | Light behind, Face light, Edge light, Sparks, Shine, Light rays | Colour spread, Colour cycles, Hue shift, Saturation, Exposure |
| Iris | 37 | 24 | Eyes, Eye size, Pupil, Slit, Eyelids, Curl | Look around, Blinks, Pulse=Pulse + Pulses, Glances, Dive, Cycles per loop | Fibres, Relief, Glow, Galaxy, Eye white, Veins | Colour spread, Colour cycles, Hue shift, Saturation, Exposure |
| Event Horizon | 34 | 24 | Distance, Tilt, Roll, Disc hole, Disc size, Gravity | Spin, Plunge, Pulse=Pulse + Pulses, Rock, Motion amount, Cycles per loop | Rings, Storm, Disc light, Halo, Beaming, Stars | Colour spread, Colour cycles, Hue shift, Saturation, Exposure |
| Infinity | 34 | 25 | Solid, Cut, Tube width, Distance, View=Tip + Look down, Lamps | Dive, Dashes, Dash run, Pulse=Pulse + Pulses, Turns, Cycles per loop | Mirror depth, Glass glow, Light, Lamp size, Floor, Exposure | Colour spread, Colour cycles, Hue shift, Saturation, Field background |
| Ferrofluid | 28 | 24 | Body, Magnets, Spikes, Sharpness, Distance, Look down | Magnet power, Reach, Pulse=Pulse + Pulses, Turns, Motion amount, Cycles per loop | Heat, Oil film, Back light, Lamps, Lamps turn, Exposure | Colour spread, Colour cycles, Hue shift, Saturation, Field background |
| Medusa | 30 | 24 | How many, Size, Bell shape, View, Tentacles, Length | Stroke=Stroke + Strokes, Sway, Rise, Direction, Turns, Cycles per loop | Glow, Heart, Sparks, Water, Arms, Veins | Colour spread, Colour cycles, Hue shift, Saturation, Exposure |
| Lightning | 25 | 23 | Scene, Bolts, Reach, Spread, Width, Branches | Strikes, Linger, Crawl, Motion amount, Motion phase, Cycles per loop | Light, Air glow, Cloud, Sea, Jagged, Exposure | Colour spread, Colour cycles, Hue shift, Saturation, Field background |
| Swarm | 24 | 22 | Form, Turns into, How many, Spark size, Distance, Look down | Flow, Burst=Burst + Bursts, Turns, Motion amount, Motion phase, Cycles per loop | Trails, Lens blur, Light, Exposure, Field background | Colour spread, Colour cycles, Hue shift, Saturation |
| Corridor | 37 | 23 | Shape, Size, Drawings, Space between, Bend, Twist | Dance, Moves, Sink or rush, Aim, Look around, Cycles per loop | Frame, Line width, Dust, Light, Pulse, Frame shape | Colour spread, Colour cycles, Hue shift, Saturation, Exposure |
| Voxels | 33 | 24 | Shape, Size, Tile, Tile size, Distance, Look down | Dance, Moves, Burst=Burst + Bursts, Turns, Wall waves, Cycles per loop | Room, Grid, Light, Sway, Room width, Exposure | Colour spread, Colour cycles, Hue shift, Shape colour, White tiles |
| Afterimage | 25 | 21 | Figure, How many, Close up, Echoes per loop, Echoes kept, Grow | Dance, Rounds, Flow to hit, Canon, Turns, Cycles per loop | Echo light, Wash, Outline, Break up, Body light, Exposure | Hue shift, Saturation, Field background |
| Arabesque | 33 | 24 | Pattern, Growth=Growth + Growths, Tilework, Repeats, Petals, Detail | Spread, Morph, Zoom, Turns, Motion amount, Cycles per loop | Line width, Fill, Overlap, Light, Veins, Hollow out | Colour spread, Colour cycles, Hue shift, Saturation, Exposure |
| Blacklight | 32 | 24 | Pattern, Shuffle, Patches, Detail, Mirror, Vines | Redraws, Spin, Waves=Light waves + Passes, Run, Motion amount, Cycles per loop | Line width, Fill, Glow, Light, Loose hand, Zone size | Colour spread, Colour cycles, Hue shift, Saturation, Exposure |
| Rosettes | 30 | 23 | Flowers, Rings, Petals, Lace, Difference, Drift | Build, Flow, Turns, Swell=Swell + Swells, Motion amount, Cycles per loop | Two inks, Weight, Crisp, Light, Exposure, Pattern scale | Colour spread, Colour cycles, Hue shift, Saturation |
| Op Fold | 33 | 23 | Shape, Folds, Uneven, Skew, Nest, Mirror | Slide, Moves, Run, Fly, Motion amount, Cycles per loop | Pattern, Stripes, Bulge, Light, Solid, Pattern scale | Colour, Hue shift, Back colour, Colour spread, Exposure |
| Surface | 31 | 24 | Pattern, Variant, Scale, Pattern density, Stretch, Direction | Flow, Turbulence, Delay spread, Pause, Delay from, Cycles per loop | Detail, Centre=Center horizontal + Center vertical, Relief, Lit bands, Contrast, Threads | Color drift, Hue shift, Exposure, Negative space, Saturation |
| Sculpture | 45 | 24 | Form, Fold, Stretch, Opening, Framing, Orbit=Orbit + Elevation | Breath, Swell, Roll, Turns per loop, Copy delay, Cycles per loop | Twist, Copies, Neon lines, Light angle, Palette light, Light power | Exposure, Colour bands, Saturation, Hue shift, Backdrop |
| Fractal | 37 | 24 | Pattern, Variant, Scale, Framing, Focus=Focal point X + Focal point Y, Symmetry | Evolution, Shape dance, Zoom flight, Reveal, Morph, Cycles per loop | Detail, Line width, Contrast, Glow, Depth light, Neon | Color drift, Coloring, Colour run, Exposure, Hue shift |
| Oil Slides | 34 | 21 | Layout, Pool size, Paint coverage, Cell size, Lens size, Glass dome | Slide travel, Relative rotation, Drag, Cycles per loop | Organic shape, Thickness, Optical sheen, Filaments, Caustic light, Light angle | Ink amount, Saturation, Hue shift, Exposure, Substrate |
| Liquid Light | 34 | 24 | Cell size, Size range, Density, Crowding, Merge, Far layer | Drift, Flow, Press, Press size, Press=Press horizontal + Press vertical, Cycles per loop | Drop light, Rim light, Thickness, Wash, Rim shade, Floaters | Saturation, Hue shift, Exposure, Colour fringe, Vignette |
| Oscilloscope | 38 | 24 | Oscilloscope mode, Figure=Figure + Second figure, Size, Ring, Fill frame, Traces | Sway, Signal, Morph, Float, Phase drift, Cycles per loop | Intensity, Halo, Bloom, Dashes, Afterglow, Beam width | Hue shift, Saturation, Exposure, Colour fringe, Colour travel |
| Super 8 Paint | 48 | 23 | Mode, Geometry scale, Paint coverage, Paint destruction, Direction, Geometry steps | Film frame rate, Frame advance, Projector shutter, Motion amount, Projector view, Cycles per loop | Paint texture, Pigment bleed, Scratches, Lamp through paint, Light leaks, Texture scale | Saturation, Hue shift, Exposure, Substrate, Color fading |
| Graphic Patterns | 30 | 24 | Family, Look, Pattern size, Pattern stretch, Pattern angle, Place=Pattern horizontal + Pattern vertical | Motion depth, Palette motion, Delay spread, Pause, Full turns per loop, Cycles per loop | Corner roundness, Columns, Uneven widths, Waves across, Centre opening, Wave height | Color balance, Palette repeats, Hue shift, Exposure, Saturation |
| Orbital Chroma | 57 | 23 | Piece shape, Piece count, Piece size, Arrangement, Overall radius, Coiling | Movement, Motion speed / direction, Piece tumble, Movement amount, Wave stagger, Long-form movement | Background, Background opacity, Pattern density, Pattern contrast, Quiet centre, Framing | Saturation, Hue shift, Exposure, Colour drift, Colour placement |
| Smoke Cloud | 19 | 19 | Form size, Dark centre, Ring, Dark channels, Outer smoke, Shear | Turbulence, Plumes, Beat punch, Beats per loop, Audio response | Smoke, Softness, Persistence, Lighting, Sparkle | Hue shift, Saturation, Exposure |
| Morphogen | 57 | 23 | Growth, Density, Form, Form size, Stripe width, Alignment | Chaos, Warp, Impact, Flow type, Spiral, Speed | Liquid, Heat, Prism, Metal, Line sharpness, Roughness | Palette, Iridescence, Saturation, Exposure, Film thickness |
| Kaleidoscope | 28 | 21 | Symmetry, Mirrors, Spiral, Source, Motif, Motif scale | Source drift, Zoom per loop, Twist, Morphs into, Morphs per loop, Cycles per loop | Line weight, Source size, Lens, Melt, Warp before fold, Warp after fold | Hue shift, Exposure, Saturation |

Three modes have a list of their own:

| Mode | Shape | Motion | Light & detail | Colour, under the palette |
|---|---|---|---|---|
| Oscilloscope, Ember Pulse (`scopeMode=1`) | Oscilloscope mode, Size, Opening, Filament density, Outer contours, Sparks | Turbulence, Pulse=Pulse depth + Phrases per loop, Ring strength, Rest level, Smoke lift, Smoke curl | Intensity, Halo, Bloom, Afterglow, Beam width, Smoke | Heat, Hue shift, Saturation, Exposure, Smoke lighting |
| Surface, Fold (`style=4`) | Pattern, Variant, Fold shape, Opening size, Opening stretch, Opening tilt | Opening motion, Path size, Path cycles per loop, Flow direction, Colour cycles per loop, Morph time (s) | Place=Opening X + Opening Y, Inner flow, Inner stretch, Band spacing, Pinch, Contrast | Hue shift, Exposure, Saturation, Colour phase, Rim light |
| Kinetic Relief, Concertina (`reliefMode=2`) | Relief construction, Pattern scale, Pleats, Field background | Hinge opening, Cycles per loop, Motion amount, Motion phase, Delay spread, Pause | Light behind, Light angle, Roughness, Shadow strength, Fill light, Clear coat | Colour spread, Saturation, Hue shift, Exposure, Palette light |

## The columns of each effect

Amount, where there is one, stands on top of the first column and is counted in the settings. In Mosaic the type menu takes the place of the last setting there, which moves to the second column.

| Effect | Settings | First column | Second column |
|---|---|---|---|
| Colour | 3 | Saturation, Hue shift, Exposure | – |
| Tone | 6 | Tonal contrast, Contrast pivot, Midtone gamma, Shadow lift, Highlight compression, Vibrance | – |
| Colour balance | 6 | Temperature, Tint, Shadow tint, Shadow colour, Highlight tint, Highlight colour | – |
| Gradient map | 7 | Colours, Midpoint, Repeats, Offset | Cycles per loop, Keep brightness |
| Key | 6 | By, Low, High, Invert key | Softness |
| Glow | 8 | Size, Threshold, Colour, Streak | Colour spread, Streak angle, Streak shape |
| Colour split | 5 | Shape, Angle, Smoothness, Channel order | – |
| Neon trails | 14 | Line width, Detail, Glow, Picture | Lines, Line colour, Hairs, Hair length, Flow, Swirl size |
| Light rays | 10 | Length, Threshold, Centre X, Centre Y | Shafts, White light, Dim picture, Sway, Turns per loop |
| Electric | 11 | Bolts, Size, Follow picture, Glow | Jagged, Width, Colour, Picture, Strikes per loop, Crawl |
| Bokeh | 12 | Size, Lights, Threshold, Brightness | Lens shape, Rim, Blur picture, Drift, Twinkle, Drifts per loop |
| Depth | 14 | Near, Show, Look sideways, Look up / down | Smooth, Perspective, Paper layers, Sway, Light, Light from |
| Point cloud | 17 | Dot size, Form, Lean, Turn | Dots, Dot colour, Glow, Height, Scatter, Sway |
| Raster lines | 12 | Width, Height, Surface, Lean back | Lines, Colour, Smooth, Turn, Sway, Sways per loop |
| Blocks | 16 | Form, Rows, Gap, Turn | Height, Uneven, Body, Tilt, Sway, Wave |
| Warp | 6 | Type, Scale, Angle, Colour fringe | Cycles per loop |
| Liquid | 7 | Style, Scale, Detail, Colour fringe | Flow steps, Cycles per loop |
| Luma Warp | 8 | Driven by, Direction, Angle, Threshold | Read from, Softness, Colour fringe |
| Polar | 7 | Type, Repeats, Centre Y, Twist | Centre X, Tunnel travel per loop |
| Mirror | 5 | Type, Segments, Angle, Turns per loop | – |
| Pixel sort | 14 | By, Low, High, Angle | Reverse, Max run, Uneven runs, Chance, Invert range, Shape |
| Strata | 18 | Shape, Line width, Angle, Fill | Density, Pivot, Shade, Black level, Colours, Colour spread |
| Shatter | 14 | Break, Shards, Hit X, Hit Y | Gaps, Spread, Tumble, Hits per loop, Pull together, Colour split |
| Prism dome | 16 | Glass, Overlap, Size, Centre X | Shell width, Bend, Detail, Centre Y, Domes per loop, Burst |
| Punch | 8 | Hits per loop, Zoom, Roll, Length | Shake, Motion blur, Colour split |
| Print screen | 16 | Type, Size, Colour, Paper | Angle, Wave, Tone floor, Largest mark, Invert, Area |
| LED wall | 10 | Pitch, Size, Background, Brightness | Shape, Glow, Dead LEDs, Scan lines, Flicker |
| Characters | 12 | Set, Size, Colour, Background | Weight, Contrast, Brightness, Cell light, Glow, Swap chance |
| Tiles | 8 | Style, Size, Grout width, Grout colour | Relief, Light angle, Shine |
| Flat colour | 7 | Bands, Outline width, Palette rotation, Palette cycles per loop | Band softness, Outline colour |
| Chrome | 10 | Finish, Relief, Softness, Ripple size | Picture colour, Cover, Ripple, Light turns, Ripples per loop |
| Labyrinth | 7 | Size, Relief, Colour, Picture | Growth, Weight |
| Rain on glass | 7 | Drops, Size, Mist, Falls per loop | Running, Shine |
| Cut-up | 10 | Panels show, Cuts, Busy, Colour flips | Follow picture, Zoom, Lines, Line light, New cuts per loop |
| Tracker | 11 | Points, Size, Inside, Picture | Marks, Threshold, Links, Line width, Numbers, Colour |
| Time displacement | 11 | Mode, Slices, Twist, Zoom | Span, Direction, Delay map, Slice blend, Map scroll, Colour lag |
| Feedback | 28 | Echo zoom, Echo rotation, Hold brightness, Source window | Vanishing point X, Vanishing point Y, Echo tilt X, Echo tilt Y, Echo lens, Source frame |
| Datamosh | 10 | Push, Block size, Repeat motion, Errors | Melt, Ghost edges, Cut to, Heal, Resets per loop |
| VHS | 7 | Tracking wobble, Colour bleed, Noise bands, Tape age | Head switching, Rolling bar per loop |
| Dropout | 6 | Chance, Bands, Fill, Burst length | Unevenness |
| CRT | 11 | Phosphor, Screen curve, Brightness, Glass glow | Screen mask, Mask size, Dark corners, Outside the screen, Scan lines, Scan line depth |
| JPEG damage | 7 | Block size, Colour damage, Stream errors, Block changes per loop | Quality, Broken blocks |
| Databend | 9 | Mode, Distance, Row height, Depth | Direction, Repeats, Channel split, Cycles per loop |

## Sources

- Bitwig Studio: https://www.bitwig.com/overview/ and https://www.bitwig.com/whats-new/
- Ableton Live: https://www.ableton.com/en/live/ and https://www.ableton.com/en/live-manual/12/working-with-instruments-and-effects/
- McGrenere, *The Design and Evaluation of Multiple Interfaces* (2002): https://www.cs.ubc.ca/~ksbooth/PUB/docs/JMcGrenere2002.pdf
- Findlater and McGrenere, *A comparison of static, adaptive, and adaptable menus* (2004), summary only: https://www.cs.ubc.ca/labs/edapt/papers/findlater2004.pdf

## The whole app on Rail (28 Dec, asked for by Greg after seeing stage 1)

Greg: the language of Create goes to every section and the top; effects are still hard to tell apart when there are a few; the instrument should fold.

- **One look.** Near-black ground, flat panels with 4 px between them, corners of 4 px, buttons as plates without a border, fields as wells in the ground colour, 2 px slider lines. Top bar, toolbars, library, layers, status line, menus, dialogs and Perform all use it. The accent marks the one main action of a screen: Open output in Camera and Map, Start show in Perform. State colours (Blackout, queued, playing, the guard) are as they were.
- **One rack.** Camera, Map, and clip editing in Perform use the same rack, room sharing and rows as Create. The old rack's layout and device files are gone. A panel drawn by its own screen (Camera, Shape, Sound) flows into columns of the same width; what does not fit waits behind All.
- **Effects apart.** Each effect has a colour of its own, on its rail, its amount and lines, a tint of its panel, its dials, and its tile in the library while it is in use. No two effects share one; a test holds that.
- **Folding.** A press on the instrument's name folds it to its rail and the effects take the room. It stays folded for that layer until the layer plays another instrument, and as shapes and looks are picked in Map and Camera. The dials still play it.
- **What opens first in Map** is what the shape plays: Looks, Vary and Edit in Create are there.

### Layers, words and numbers (Greg, 28 December)

- **Layers.** A chip has a × ; the open list has a blending menu, an opacity slider that works, and the same ×; ⌫ and a right-click menu do it too. ⌘Z brings a layer back. A composition can be emptied: the rack then says to pick an instrument, and Export and Add to show wait for one. A look that plays on a shape keeps its last layer. Builds from before this cannot open a composition saved with no layers.
- **Words.** Nothing on any screen can be highlighted but what is typed.
- **Numbers.** Camera's sliders and dials and Perform's live dials read as Create's do: 100 is a full bar, and only counts, seconds, degrees and rates read as what they are. Kept values did not change.
- **Messages** stand over the picture, above the controls along the foot.

### Pop-ups, colours and names (Greg, 28 December)

- **Pop-ups.** Whatever opens over a screen closes on a press beside it and on Esc: the layer list, Map's list of shapes, a setting's motion and sound, Check Set, "End the show?" (the show goes on), menus and dialogs. The press still does what it was for, and Esc closes one thing at a time and keeps what is selected. The MIDI map (⇧⌘M) stays, because it follows the setting you click. `scripts/verify-popups.mjs`.
- **Colours.** Six more schemes. Cobalt, Grape and Reef wear the colour itself; Daylight, Sky and Blossom are light. A device's drawing stays on black glass in all of them, and a projector window keeps the first scheme. Every word reads at 4.5 to 1 in all thirteen: `scripts/verify-schemes.mjs`.
- **Names** that were cut short got shorter ones, with the full name on hover, and "Color" is "Colour" everywhere on screen.

