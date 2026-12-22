# Instruments: full notes
Method: matrix by script (../instruments/matrix.txt); real fragment shaders translated to C++ and run on the CPU (../instruments/cpu, sheets *.png). Not a GPU or in-app result. "Traced" = read only.

## Findings
1. P2 Add -> Texture Cuts / Prism Rings / Fluted Glass overrides. App.tsx:668. organic .65 is hidden for Texture Cuts but its domain() still bends the pattern; no slider undoes it. motion .55 on all three. add.png + visibility script.
2. P2 Moire and Fluted safety caps use the authored clip length. StudioRenderer.ts:1110 -> InstrumentRenderer.ts:51,57; notes LayerControls.tsx:306,312. Computed at speed 4, Safety Show (cap 2.5/s): Rings 5.5, Turbine 5.9, Mesh 6.5, Aurora 8.4, Newsprint 8.4, Silver 7.2 fringes/s. Fluted's description discloses the limit, Moire's does not. Check Set WAVES has no moire.
3. P2 Motion knob at 0 jumps to the opening frame (uMotion>0.?uPhase:0.). Mean change of 255, 1->.02 | .02->0 | one normal frame: louvre .8|95.8|2.5, dotlattice 59|103|2.3, moire 66|79|3.8, chromablocks 37|55|3.2, agate 12|46|.6, lantern 14|34|.7, rings 100|92|18.7. Freezing at 0 is documented; the jump is not.
4. P2 Motion phrase does nothing on rings, fluted, moire (difference 0.0) and Living Ink Evolving (traced). LayerControls.tsx:390.
5. P3 Chroma Blocks Morph: barPx/barAlong of the ring and tunnel layouts leak into the blend. instrument-shaders.ts:331-341. Loop join mean .0099, max .91 (about .0003 on a flat wall). shift.png.
6. P3 Chroma Blocks Hall of Light, Afterglow, Colour Room: 13 dead sliders (barUneven Glow Stripe Line Gap Fine Stand Loose Fringe Flow Slide Hits Cycle). barSwell (default pin) dead in 11 of 18 looks. barHits dead at Pulse 0.
6b. Same looks, barWidth is a default pin at 2.5: one step below 2.5 the row stops being one block, so the whole picture changes and a hard vertical block edge appears (width.png). "At the top, one block fills the row" documents the special case; the jump on a live knob is not mentioned.
7. P3 other dead-in-mode controls: moireSwell (pin) on Spokes/Turbine; moireAngle, moireSweep on Rings (disclosed); agateGrain (pin) on Thermal, about 0 on Neon; totemTurns on Orbs/Drop; dotTurn on Cone; snap at sequence 0; Living Ink ageColour/loopReturn/pigmentCarry/surfaceHole/simulationQuality outside Evolving; resonance flowDirection/travel/eddyScale/sheenAngle at organic/anisotropy 0; prism* on Mono rings.
8. P3 Palette ignored: Prism Breath (rings default) and Static Fan; Texture Cuts "Stone Cuts". Swatches still shown.
9. P3 Knobs change job when a mode hides a pin. knob-layout.ts:74-75. Agate Flat->Tunnel: Grain 7->6, Hue 8->7, knob 8 empty. Strata Figure->Dunes shifts 5-8.
10. P3 Resonant Sand "Snap speed" reads backwards. instrument-shaders.ts:1093. 0 = instant cut, 1 = 45% of the hold.
11. P3 Fluted "Limited here": see suspects.
12. P3 kindArt.ts lacks kaleidoscope and smokecloud; blank thumb in Map content card until a preset preview exists.
13. P3 angle sliders cannot return to 0: min -pi, step .01 gives -0.0015927 (project.ts:1020 with instruments.ts:12). Rotation: 6.1 px of tilt across 3840 px. Double-click reset and typing do give 0.
14. Note: Sound Tunnel Echo sits on knob 8 middle; raising it switches live sound to the built-in rhythm. README line 11 documents that, so not a finding.
15. Note: README never names "Orbital Chroma" or "Smoke Cloud".

## Suspects
- Fluted "Limited here": confirmed. At the default 10 s, 5 of 6 looks show it (4 breath+drift, Indigo drift only; Pastel none). At 16-30 s only Neon Ribs. The note is true; looks were tuned for 20 s. Freshly added at motion .55: only Neon Ribs.
- Pane seams: by design, ragged per flute; hard step() without anti-aliasing, steps follow the top pane's flutes so they cut lower ribs mid-width. Seam jag 0 straightens.
- Indigo Ink: confirmed, 19% of glass under .10 luma, 25% under .15 (p10/50/90 .03/.26/.49), from marbleShadow .7.
- Pastel Calm: confirmed, p10/50/90 .71/.74/.77, contrast .04 (others .09-.28).
- slitDecay and iridescence script failures: app right, old script wrong; current script skips keys of other finishes and tests only shown iridescence. Traced, script not run.

## Passes
All kinds have label, presets, 6-8 pins, 20+ knobs, export entry. No unknown, out-of-range, duplicate or non-integer loop preset values; all validate. Fuzz: 100 extreme settings x 13 kinds over 9:16, 32:9, 1:1, 16:9, 32x32: no NaN, no loop seam except item 5.
Relative CPU cost per pixel (Fluted about 157): halo-stack 213, strata-two 176, chroma-melt 116, others lower. No proven slowness.

## Not checked
GPU output, verify/bench scripts, Relief solid/concertina and Evolving Ink renderers, Sound Tunnel dot renderer (traced), Strata line pass look, real sound/MIDI, 4K timing. Livingink patterns were stubbed.

## Matrix (kinds x registries)
== all kinds
livingink | Living Ink | art=true | presets=3 | pins=8 | knobs=24 | start=tidal-pigment | readme=true | bench=false | export=true
relief | Kinetic Relief | art=true | presets=6 | pins=6 | knobs=22 | start=breathing-facade | readme=true | bench=false | export=true
resonance | Resonant Sand | art=true | presets=3 | pins=6 | knobs=22 | start=- | readme=true | bench=false | export=true
texturecuts | Texture Cuts | art=true | presets=6 | pins=6 | knobs=22 | start=- | readme=true | bench=false | export=true
glitchtunnel | Feedback Glitch | art=true | presets=5 | pins=8 | knobs=24 | start=- | readme=true | bench=false | export=true
rings | Prism Rings | art=true | presets=7 | pins=8 | knobs=24 | start=- | readme=true | bench=false | export=true
fluted | Fluted Glass | art=true | presets=6 | pins=8 | knobs=24 | start=- | readme=true | bench=false | export=true
soundtunnel | Sound Tunnel | art=true | presets=7 | pins=8 | knobs=24 | start=tunnel-afterglow | readme=true | bench=false | export=true
louvre | Louvre Totem | art=true | presets=6 | pins=8 | knobs=24 | start=louvre-totem | readme=true | bench=false | export=true
strands | Wave Strands | art=true | presets=6 | pins=8 | knobs=24 | start=wave-strands | readme=true | bench=false | export=true
lantern | Lens Lantern | art=true | presets=6 | pins=8 | knobs=24 | start=lens-lantern | readme=true | bench=false | export=true
agate | Agate | art=true | presets=8 | pins=8 | knobs=24 | start=agate-film | readme=true | bench=false | export=true
dotlattice | Dot Lattice | art=true | presets=7 | pins=8 | knobs=24 | start=dot-blackbody | readme=true | bench=false | export=true
chromablocks | Chroma Blocks | art=true | presets=18 | pins=8 | knobs=24 | start=chroma-hall | readme=true | bench=false | export=true
strata | Strata | art=true | presets=8 | pins=8 | knobs=24 | start=strata-pillar | readme=true | bench=false | export=true
moire | Moiré | art=true | presets=7 | pins=8 | knobs=24 | start=moire-rings | readme=true | bench=false | export=true
surface | Surface | art=true | presets=18 | pins=8 | knobs=24 | start=- | readme=true | bench=false | export=true
sculpture | Sculpture | art=true | presets=7 | pins=6 | knobs=22 | start=- | readme=true | bench=false | export=true
fractal | Fractal | art=true | presets=29 | pins=8 | knobs=24 | start=- | readme=true | bench=false | export=true
oil | Oil Slides | art=true | presets=4 | pins=6 | knobs=22 | start=- | readme=true | bench=false | export=true
liquid | Liquid Light | art=true | presets=6 | pins=6 | knobs=22 | start=- | readme=true | bench=false | export=true
scope | Oscilloscope | art=true | presets=21 | pins=6 | knobs=22 | start=- | readme=true | bench=false | export=true
super8 | Super 8 Paint | art=true | presets=5 | pins=6 | knobs=22 | start=- | readme=true | bench=false | export=true
graphic | Graphic Patterns | art=true | presets=20 | pins=8 | knobs=23 | start=- | readme=true | bench=false | export=true
orbital | Orbital Chroma | art=true | presets=14 | pins=6 | knobs=21 | start=orbital-wall-blueprint | readme=false | bench=false | export=true
image | Image | art=false | presets=0 | pins=6 | knobs=22 | start=- | readme=true | bench=false | export=true
smokecloud | Smoke Cloud | art=false | presets=15 | pins=7 | knobs=23 | start=- | readme=false | bench=false | export=true
morphogen | Morphogen | art=true | presets=6 | pins=8 | knobs=24 | start=- | readme=true | bench=false | export=true
kaleidoscope | Kaleidoscope | art=false | presets=20 | pins=8 | knobs=24 | start=kaleido-neon-bloom | readme=true | bench=false | export=true

Bench/verify by grep (the matrix's bench=false column is a script miss, ignore it): bench.browser.mjs names only fluted and soundtunnel. verify-instruments.mjs does not name texturecuts, louvre, strands, lantern or agate directly.
