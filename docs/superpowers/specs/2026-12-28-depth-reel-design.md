# Depth looks from two reels: Corridor, Voxels, Heat, Net

Branch `depth-reel`, on five-wild-instruments and chain-rack. Not merged, pushed or installed.

**Source.** Two reels by @angad.aedalus (27 Dec 2026). They are a source of separate ideas, not something to copy whole: outlines that sink into a hallway, a room of tiles by depth, light made only by change, a net that people push into.

**Camera** has all four. **Create** has Corridor and Voxels, with a drawn dancer of fourteen bones (`src/rendering/figure.ts`), because Create has no camera. Heat and Net are left out of Create on purpose: both are answers to a real body, and without one they are only a colour cloud and a grid.

**Rules kept**
- Answers at once: the nearest outline, tile and net are always now. Visitors take a wait for a fault.
- Something to see in an empty room from every start, and room for a crowd.
- Black is black, for see-through screens. Only the glow puts light between the lines, so it starts low, and at 0 the gaps are exactly 0.
- Create is a pure function of time: whole drawings, rows, turns and bursts per loop, so every loop closes and any frame can be drawn alone.
- In Corridor the moving drawing is always lit and the others come off it. New ones popping in flashed about 11 times a second.

**Limits.** Net, Corridor and Voxels lean on the depth and person models; while those start, people stand as flat shapes. Corridor is the heaviest at 4K (20 to 25 ms a frame on this Mac), so run it at 1080p for 60 pictures a second.
