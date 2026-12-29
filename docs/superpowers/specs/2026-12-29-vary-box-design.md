# Vary box

Greg, 29 Dec 2026: bring Vary to the rest of the app, more than its four settings, a smooth change, and a way to lock the look of a setting first. "A good thing for just playing around to see if anything inspires you." Not clunky. "A box that opens at the end of the chain, and whatever is selected is changed." The mockup (work/ui-directions/vary/index.html) was approved: "Yep looks good", with a scrolling history menu and finer control over the settings. Then: "write the design and build it".

## What it is
One box at the right end of the rack on Create, Camera, Map, Mix and Perform's clip editing. It is named after the selected device, wears its colour, and changes only that device.

- **Amount** 5 to 100. Up to 60 it stays near the form it has. Over 60 it may borrow the form (style, layout, mode) of another ready-made look of the same instrument, more often the higher it is. At 100, always.
- **Glide** 0 to 8 s.
- **Auto** Off, 1, 2 or 4 bars. Starts off. Follows the app's tempo when that is running, else the tempo last set. Goes off when another device or layer is chosen, when a look is picked from the history, and on Undo.
- **Vary**, with a thin line that fills as it glides or as the bars pass.
- **‹ 3 of 9 ›** and a menu of every look tried, newest on top, up to 50, scrolling. It stays open while looks are tried. Instruments have small pictures; an effect alone has nothing to draw without what is under it, so Camera and the Mix master have numbers.
- **How much** (the arrow opens the box wider): a share of Amount for Shape, Motion, Light and Colour, or for each setting of an effect or a Camera look. 0 leaves it alone.
- **Limits**: while it is on, dragging an end of a setting says where Vary may land; a press locks it; a double-click frees it. Small brackets and a lock stay visible afterwards. A lock on a column's heading holds the whole column. A hand can always go past them.

It folds to a rail like every device, with Vary still on it, and starts folded where the rack is narrow.

## What Vary never touches
An effect's own amount. Anything that moves by itself or follows sound. Settings that restart the picture. Safety, quality and flashing settings. A setting that is off in the look stays off. These rules are `varyLayer`'s, which keeps working as it does.

What is not a layer's setting: a Camera look varies through its dials, with no brackets on its rows (How much at 0 holds one still). Camera's source, Map's shape, picture and sound, Output and Layer have nothing to vary, and the box says so.

## The glide
The new look is saved at once, in one step of Undo. Only the drawing goes there slowly.

A glide is a small note: the layer's id, where each setting and colour comes from and goes to, and how long. `src/core/glide.ts` keeps them; each screen passes its project through `glided(project, now)` just before it draws. The note also goes to the open projector windows, ahead of the change itself.
- Its clock starts at the first frame that draws the new look, so a look that takes a moment to get ready loses nothing.
- A setting glides only while the saved value is still the one the note heads for. Grabbing a slider, Undo, or another look drops it, with nothing to cancel.
- A second Vary starts from what is on screen.
- Whole-number choices change at halfway. The seed is held, since it cannot glide; with Glide at 0 it changes as it does today.
- Exports, stills and saving never see it.

Camera's look settings are not a layer's, and Camera has no Undo: those are moved as a hand would move them.

## Approaches
1. **Glide in the drawing** (chosen). One undo step, saving mid-glide saves the new look, no load on the operator's screen.
2. **An invisible hand**: an edit every frame, as a slider makes. Least code, and it needs nothing in the output windows. Measured in the running app with 25 settings moving: 120 fps fell to 25 to 60, and to 24 on Kaleidoscope. Refused.
3. **Crossfade two pictures.** Double the drawing, and a dissolve is not a change of shape. Refused.

## Where things are kept
Amount, Glide and folded: on this computer. Locks, limits, shares and the history: until the app closes, by instrument or effect; never in a project file.

## What it replaces
Create's Vary button, its popover and the four Keep locks. Where the rack is not on show (side panel) a plain Vary button stays. A click on the canvas, the layer list's shuffle and Vary in the device menus use the box's settings. Left alone: Map's Vary, Vary each and the beat trigger, and Vary in a Mix deck's menu, which vary a whole look.

## Checks
Unit: limits, locks, shares, effects' amounts, safety settings, forms over 60, every instrument; the glide's start, end, halfway, grab, undo. In the app: one undo step, Auto's one undo step, history and its menu, limits by hand, and the projector's own picture gliding in Create's clip editing, Map and Mix.

Not now: gliding for A to D and Random, six looks at once.
