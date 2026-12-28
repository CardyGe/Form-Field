# Five wild instruments: Infinity, Ferrofluid, Medusa, Lightning, Swarm

27 December 2026. Asked for: five more world-class, unique instruments, with research into what VJs and other apps use. The choice was handed over, so these picks are Claude's own calls.

## What the research found

- **Juicebar**, the plugin shop for Resolume, sells [Thunder, FlyMorph, Lasers, Chladni, Galaxy, Spider Points and more](https://get-juicebar.com/type/source). Lightning and shape-changing particles are things VJs pay for on their own.
- **Notch** builds its particles from [flocking, curl flow, vortex, explode and mesh attractors](https://manual.notch.one/).
- **TouchDesigner** artists are teaching [sound-driven particles](https://derivative.ca/community-post/tutorial/audio-reactive-particles-using-touchdesigner-pops/75525).
- **MadMapper** ships [Caustics, Clouds, Dunes, Particles and Radial Spectrum](https://github.com/madmappersoftware/MadMapper-Materials/tree/main/Materials/Factory); **Synesthesia** lists [Magnetismic, Swarm Pillars and Particulate](https://www.synesthesia.live/public-release/changelog/1.18.0.39.html).
- From art: Anthony James's [mirrored light portals](https://www.designboom.com/art/anthony-james-portal-icosahedron-led-sculpture-11-21-2019/), Sachiko Kodama's [ferrofluid towers](https://digitalartarchive.at/database/work/2230), and [how a jellyfish swims](https://www.scitepress.org/Papers/2009/17924/17924.pdf).
- VJ craft: [darkness, contrast and slow sweeps](https://www.ticketfairy.com/blog/vj-grammar-for-drum-bass-vs-deep-140-tailoring-visuals-for-bass-music-festivals).

No sales or popularity figures were found anywhere, so nothing here claims to be "what top VJs use most".

## Approaches

1. **Flat shaders only**, like most of the library. Cheap to add, but jellyfish threads, 160,000 sparks and mirror-black spikes are slow or impossible that way.
2. **Simulations** (flocking, fluid). Real behaviour, but no exact loop, no seeking, and export would differ from the stage.
3. **Real shapes placed by pure functions of time** (chosen). Every spark, thread, spike and bolt works out its own place from its number and the moment. Loops close exactly and any moment can be drawn alone.

## How each is drawn

- **Infinity:** follows each ray from mirror to mirror exactly, up to 16 reflections. The solids come from `src/core/infinity.ts`.
- **Ferrofluid:** a fine mesh pushed out along evenly spread points, with exact slopes, mirroring a dark room of coloured lamps.
- **Medusa:** one animal mesh repeated up to 14 times, drawn back to front (far wall, arms, threads, near wall) so bodies hide what is behind them; hanging parts replay the bell's stroke later the further down they are. The arms are ruffled ribbons. Rebuilt on 28 Dec: the first version had rings that read as eyes and a second dome inside the first.
- **Lightning:** bolts are the cheapest routes back to the root through a field of uneven cells (`growTree` in `src/core/lightning.ts`, after [Xu and Mould's path planning](https://gigl.scs.carleton.ca/papers/lightning2.pdf)); the same method fills a wedge with branches for Burst. The cloud is marched at 324 lines with each strike as a lamp inside it. Rebuilt on 28 Dec: the first version split a line in half eight times and lit a flat cloud.
- **Swarm:** 12,000 to 160,000 sparks, nine forms, all laid out in one order so one unwinds into the next.

`src/rendering/light-stage.ts` holds what the four built from shapes share.

## Limits

- Flashing, measured over whole loops with white bolts on full (dark-to-light changes of 10% over a quarter of the frame, averaged over 16 by 9 areas): a strike is one flash, which is what Check Set counts. Of the 40 looks the most is Fall In, 1.5 in its busiest second. Red flashing was not measured apart.
- One layer at 4K on an M5 Pro took 5 to 30 ms a frame. More Mirror depth, Lamps or Lens blur than the looks use takes longer.
- 24 different bolts a loop. More strikes than that repeat shapes in new places.
- Not tried on a real projector, or with real music.
