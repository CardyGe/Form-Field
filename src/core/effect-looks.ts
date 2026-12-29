/**
 * Ready-made examples of the effect pack for the library: what each effect can do, and some stacked. Each names only what
 * differs from the effects' opening settings, amounts included.
 */
export interface EffectLook { name: string; description: string; params: Record<string, number> }
export const EFFECT_LOOKS: Record<string, EffectLook[]> = {
  'Halo lines': [
    { name: 'Contour Map', description: 'Hair-fine white lines run out from the shapes to the edge of the picture.', params: { auraAmount: 1, auraColour: 1, auraWidth: 1.2, auraGap: .024, auraReach: 1.4, auraGlow: .4, auraPicture: .2, auraRuns: 4 } },
    { name: 'Paper Layers', description: 'Sheets of cut paper in the layer palette, stacked round the shapes.', params: { auraAmount: 1, auraForm: 2, auraColour: 2, auraGap: .045, auraSmooth: .75, auraReach: 1.5, auraPicture: 1, auraWave: .3, auraRuns: 3 } },
    { name: 'Rainbow Aura', description: 'Broad bands of the whole spectrum pulse away from the shapes.', params: { auraAmount: 1, auraForm: 1, auraSide: 0, auraColour: 3, auraGap: .06, auraWidth: 6, auraReach: 1, auraGlow: 1.2, auraPicture: .9, auraRuns: 8 } }],
  Lasers: [
    { name: 'Main Stage', description: 'A wide fan of beams rolls through thick smoke.', params: { laserAmount: 1, laserCount: 20, laserSpread: .95, laserWidth: 2.5, laserSmoke: .9, laserWave: .8, laserSweeps: 4, laserPicture: .35 } },
    { name: 'Green Ceiling', description: 'Green beams from high up cut across the room.', params: { laserAmount: 1, laserForm: 2, laserColour: 2, laserCount: 11, laserSpread: .75, laserSmoke: 1, laserLight: .7, laserWidth: 2.2, laserFollow: 0, laserSweeps: 3, laserPicture: .5 } },
    { name: 'Starburst', description: 'Beams in the layer palette burst from the middle.', params: { laserAmount: 1, laserForm: 3, laserColour: 1, laserCount: 24, laserWidth: 2, laserLight: 1.6, laserSweep: .8, laserPicture: .6 } }],
  Sparks: [
    { name: 'Angle Grinder', description: 'Showers of hot, fine sparks fall from the light.', params: { sparkAmount: 1, sparkForm: 1, sparkMany: 7.5, sparkSize: 5, sparkTail: 1, sparkWind: .1, sparkGlow: 1.2, sparkLives: 8, sparkPicture: .4 } },
    { name: 'Embers', description: 'Slow embers weave upward and gutter out.', params: { sparkAmount: 1, sparkForm: 0, sparkMany: 6.5, sparkSize: 5.5, sparkTail: .2, sparkWind: 1, sparkGlow: 1.5, sparkLives: 2, sparkBlink: .6, sparkPicture: .6 } },
    { name: 'Fireflies', description: 'Soft white lights drift and blink over a dim picture.', params: { sparkAmount: 1, sparkForm: 3, sparkColour: 2, sparkMany: 6, sparkSize: 9, sparkTail: 0, sparkGlow: 1.5, sparkBlink: .5, sparkWind: .8, sparkFrom: .1, sparkLives: 2, sparkPicture: .3 } }],
  Smoke: [
    { name: 'Ghost Rise', description: 'The picture leaves itself behind as a tall, pale column.', params: { vapourAmount: 1, vapourLength: 1, vapourCurl: .3, vapourLight: 1.4, vapourPicture: .15 } },
    { name: 'Dry Ice', description: 'Heavy smoke pours down off the shapes.', params: { vapourAmount: 1, vapourAngle: -90, vapourLength: .8, vapourScale: 2, vapourCurl: .8, vapourWisps: .35, vapourLight: 1.1 } },
    { name: 'Incense', description: 'Thin, tightly curled threads blow sideways.', params: { vapourAmount: 1, vapourAngle: 25, vapourLength: .7, vapourScale: 7, vapourCurl: 1, vapourWisps: 1, vapourLight: 1.3, vapourPicture: .5 } }],
  Scanner: [
    { name: 'Radar', description: 'A green beam goes round and leaves the shapes glowing.', params: { scanAmount: 1, scanForm: 1, scanColour: 2, scanTrail: .85, scanWires: 1, scanRuns: 4 } },
    { name: 'Sonar', description: 'Rings of light run outward, one after another.', params: { scanAmount: 1, scanForm: 2, scanCount: 3, scanTrail: .3, scanKick: .7, scanWires: .8, scanRest: .08 } },
    { name: 'Body Scan', description: 'A lit slice climbs through the picture, over its bright parts as over hills.', params: { scanAmount: 1, scanForm: 3, scanCount: 1, scanColour: 0, scanTrail: .3, scanWidth: 4, scanLight: 1.4, scanKick: .5, scanWires: .35, scanRest: .06, scanRuns: 4 } }],
  'Liquid glass': [
    { name: 'Lava Lamp', description: 'Large, soft drops that melt into each other.', params: { blobAmount: 1, blobCount: 7, blobSize: .85, blobMerge: 1, blobBevel: 1, blobShine: .9, blobBend: 1 } },
    { name: 'Glass Rods', description: 'Clear rods slide over the picture and split its colours.', params: { blobAmount: 1, blobForm: 4, blobCount: 9, blobSize: .5, blobMerge: .1, blobBend: 1, blobSplit: 1, blobBevel: 1 } },
    { name: 'Frosted Pills', description: 'Milky capsules blur what is behind them.', params: { blobAmount: 1, blobForm: 1, blobCount: 6, blobSize: .42, blobMerge: .08, blobFrost: .7, blobZoom: .5, blobShine: 1, blobPicture: .85 } }],
  'Rave glasses': [
    { name: 'Full Rave', description: 'Twelve rainbows off every light.', params: { grateAmount: 1, grateSpokes: 12, grateOrders: 1, grateReach: .26, grateLength: 1, grateLight: 2, grateTurns: 1, gratePicture: .7 } },
    { name: 'Spiral Pair', description: 'Coiled rainbows turn round every light.', params: { grateAmount: 1, grateForm: 1, grateSpokes: 7, grateOrders: 1, grateReach: .3, grateLength: 1, grateLight: 2, grateTurns: 1, gratePicture: .7 } },
    { name: 'Rainbow Cross', description: 'Four long spectra on the diagonals, breathing in and out.', params: { grateAmount: 1, grateSpokes: 4, grateTurn: 45, grateOrders: 1, grateLength: 1, grateReach: .4, grateLight: 2, grateBreath: .8, gratePicture: .6 } }],
  'Black hole': [
    { name: 'Gargantua', description: 'One great dark star with a blazing disc.', params: { sinkAmount: 1, sinkSize: .34, sinkRing: 2, sinkDisc: 1, sinkSwirl: .6, sinkOrbit: .1, sinkSplit: .5 } },
    { name: 'Binary', description: 'Two of them circle each other and tear the picture between them.', params: { sinkAmount: 1, sinkCount: 2, sinkSize: .16, sinkPull: 1.6, sinkOrbit: .65, sinkTurns: 2, sinkRing: 1.5 } },
    { name: 'Whirlpool', description: 'A small star with a long reach winds the whole picture towards it.', params: { sinkAmount: 1, sinkSize: .11, sinkPull: 2, sinkSwirl: 1, sinkRing: .5, sinkDisc: .2, sinkOrbit: 0, sinkSplit: .6 } }],
  Underwater: [
    { name: 'Swimming Pool', description: 'Bright nets of sun over a clear, shallow floor.', params: { waterAmount: 1, waterScale: 3, waterFocus: .3, waterLight: 1.5, waterDeep: .15, waterOver: .45 } },
    { name: 'The Deep', description: 'Far down: dark, blue and slow.', params: { waterAmount: 1, waterScale: 1.8, waterBend: .9, waterDeep: .85, waterTint: 1, waterLight: 1.4, waterRuns: 1 } },
    { name: 'Tide Pool', description: 'Small, quick ripples that split the light into colours.', params: { waterAmount: 1, waterScale: 8, waterBend: .9, waterSplit: 1, waterLight: 1.3, waterRuns: 4 } }],
  Blur: [
    { name: 'Warp Speed', description: 'Everything rushes out from the middle.', params: { defocusAmount: 1, defocusForm: 1, defocusKeep: .12, defocusLift: .7, defocusSway: .45, defocusTurns: 2 } },
    { name: 'Spin Cycle', description: 'Whirled round the middle, which stays sharp.', params: { defocusAmount: .75, defocusForm: 2, defocusKeep: .25, defocusLift: .6, defocusSway: .3 } },
    { name: 'Miniature', description: 'A sharp strip between soft edges, like a model village.', params: { defocusAmount: 1, defocusForm: 4, defocusKeep: .2, defocusLift: .8, defocusSway: .35 } }],
  'Fractal mirror': [
    { name: 'Cut Jewel', description: 'A hexagonal gem with lit seams that turns once a loop.', params: { refoldAmount: 1, refoldForm: 2, refoldDepth: 5, refoldLine: .8, refoldShade: .7, refoldTurns: 1 } },
    { name: 'Fan Vault', description: 'Folds that open like the ribs of a chapel roof.', params: { refoldAmount: 1, refoldForm: 3, refoldDepth: 8, refoldTurn: -62, refoldGrow: 1.3, refoldShift: .4, refoldZoom: .9, refoldShade: .6, refoldLine: .5, refoldSway: .4 } },
    { name: 'Origami', description: 'Large triangular facets, half of them in shadow.', params: { refoldAmount: 1, refoldForm: 1, refoldDepth: 3, refoldShade: 1, refoldLine: 0, refoldShift: .3, refoldZoom: 1.2, refoldSway: .5 } }],
  'Infinite tiles': [
    { name: 'Circle Limit', description: 'A disc of tiles that shrink for ever towards the rim.', params: { hyperAmount: 1, hyperForm: 0, hyperSides: 4, hyperMeet: 6, hyperFlip: 1, hyperLine: .4, hyperTurns: 1 } },
    { name: 'Far Horizon', description: 'Tiles crowd down to a horizon and stream past.', params: { hyperAmount: 1, hyperForm: 2, hyperSides: 6, hyperMeet: 4, hyperLine: .3, hyperDrift: .8 } },
    { name: 'Star Vault', description: 'Lit triangles, eight to a corner.', params: { hyperAmount: 1, hyperSides: 3, hyperMeet: 8, hyperLine: .8, hyperFlip: .6, hyperZoom: .8 } }],
  'Pixel stretch': [
    { name: 'Silk Ribbons', description: 'One side runs out into bending satin.', params: { smearAmount: 1, smearForm: 0, smearAt: .5, smearWave: .8, smearSheen: 1, smearScale: 1, smearTwist: .3 } },
    { name: 'Sunburst', description: 'The middle stays; its rim is drawn out in rays.', params: { smearAmount: 1, smearForm: 2, smearAt: .4, smearWave: .25, smearTwist: .3, smearSway: .7 } },
    { name: 'Into the Core', description: 'The colours of a circle are pulled down to its centre.', params: { smearAmount: 1, smearForm: 3, smearAt: .85, smearTwist: .8, smearSheen: .8 } }],
  'Turning rings': [
    { name: 'Combination Lock', description: 'Many thin rings click round one after another.', params: { vaultAmount: 1, vaultCount: 16, vaultTurn: 90, vaultLag: 1, vaultTurns: 4, vaultDepth: .8 } },
    { name: 'Hex Gears', description: 'Hexagons that never stop turning against each other.', params: { vaultAmount: 1, vaultForm: 2, vaultCount: 9, vaultMove: 1, vaultTurns: 1, vaultLine: .7 } },
    { name: 'Square Well', description: 'Squares inside squares swing down into depth.', params: { vaultAmount: 1, vaultForm: 1, vaultCount: 14, vaultMove: 0, vaultTurn: 60, vaultZoom: .6, vaultSwing: 1, vaultDepth: 1 } }],
  Extrude: [
    { name: 'Monolith', description: 'Deep blocks with lit ribs that run back into the dark.', params: { extrudeAmount: 1, extrudeDepth: .85, extrudeRib: .8, extrudeRibs: 30, extrudeSide: 1.6, extrudeFade: .6 } },
    { name: 'Long Shadow', description: 'Flat poster shadows that swing like a sundial’s.', params: { extrudeAmount: 1, extrudeForm: 1, extrudeDepth: 1, extrudeAngle: -45, extrudeFade: 0, extrudeSide: .7, extrudeSway: .5 } },
    { name: 'Twisted Tower', description: 'The blocks wind as they go back.', params: { extrudeAmount: 1, extrudeForm: 2, extrudeTwist: 1, extrudeDepth: .8, extrudeSide: 1.3 } }],
  Solid: [
    { name: 'Carved Planet', description: 'A shining ball with the picture carved into it.', params: { wrapAmount: 1, wrapRelief: .65, wrapShine: 1, wrapRim: .8, wrapRepeat: 2, wrapBehind: 0 } },
    { name: 'Cube', description: 'The picture on every face of a tumbling cube.', params: { wrapAmount: 1, wrapForm: 1, wrapSize: .95, wrapRelief: .15, wrapShine: .6, wrapSway: .8, wrapBehind: .3 } },
    { name: 'Portal Ring', description: 'A thick ring with the picture running round it.', params: { wrapAmount: 1, wrapForm: 2, wrapSize: 1.15, wrapRepeat: 2, wrapTilt: 55, wrapSlides: 2, wrapRelief: .35, wrapRim: .7, wrapShine: .6 } }],
  Landscape: [
    { name: 'Night Grid', description: 'A glowing wire landscape under a dark sky.', params: { terrainAmount: 1, terrainForm: 1, terrainLines: 40, terrainGlow: 1, terrainHeight: .6, terrainShade: 1, terrainSky: .15 } },
    { name: 'Contour Valley', description: 'Height lines wrap the hills.', params: { terrainAmount: 1, terrainForm: 2, terrainLines: 30, terrainHeight: .7, terrainSmooth: .8, terrainGlow: .8, terrainShade: .85 } },
    { name: 'Dunes', description: 'Large, soft hills seen from low down.', params: { terrainAmount: 1, terrainHeight: .5, terrainSmooth: 1, terrainTilt: 70, terrainScale: 1.8, terrainFog: .45, terrainShade: .8 } }],
  Room: [
    { name: 'Endless Shaft', description: 'You drop down a square shaft with lit corners.', params: { chamberAmount: 1, chamberForm: 1, chamberDepth: 1, chamberRuns: 2, chamberEdge: .9, chamberFrame: .4, chamberFog: .5 } },
    { name: 'Prism Tunnel', description: 'A three-sided tunnel that twists as you fly.', params: { chamberAmount: 1, chamberForm: 2, chamberDepth: 1, chamberTwist: .6, chamberTurns: 1, chamberEdge: .8 } },
    { name: 'Dance Floor', description: 'The picture under your feet and over your head.', params: { chamberAmount: 1, chamberForm: 4, chamberDepth: 1, chamberLens: .45, chamberFog: .6, chamberShade: .3 } }],
  'Fly-through': [
    { name: 'Hyperspace', description: 'Many sheets, close together and fast.', params: { flightAmount: 1, flightSheets: 18, flightDepth: .9, flightRuns: 2, flightFog: .5, flightScatter: .3 } },
    { name: 'Paper Theatre', description: 'A few flat sheets with bright edges, one behind the other.', params: { flightAmount: 1, flightSheets: 5, flightDepth: .4, flightTwist: 0, flightScatter: 0, flightEdge: 1, flightFog: .8 } },
    { name: 'Corkscrew', description: 'Every sheet is turned a little further than the last.', params: { flightAmount: 1, flightSheets: 14, flightTwist: 1, flightScatter: 0, flightDepth: .7, flightSway: .7 } }],
  Reflection: [
    { name: 'Still Lake', description: 'Hardly a ripple, and a cool tint.', params: { lakeAmount: 1, lakeRipple: .12, lakeFade: .2, lakeTint: .5, lakeLight: .9, lakeRuns: 1 } },
    { name: 'Canal', description: 'Water below and above, and choppy.', params: { lakeAmount: 1, lakeForm: 1, lakeLine: .3, lakeRipple: .7, lakeScale: 6, lakeGlint: .8, lakeRuns: 3 } },
    { name: 'Rainfall', description: 'Drops ring outward all over the water.', params: { lakeAmount: 1, lakeLine: .5, lakeRings: 1, lakeDrops: 6, lakeRipple: .3, lakeScale: 3, lakeLight: 1.1, lakeGlint: 1 } }],
  Silk: [
    { name: 'Stage Curtain', description: 'Heavy, narrow folds from top to bottom.', params: { silkAmount: 1, silkFolds: 8, silkDepth: .7, silkSharp: .2, silkSheen: .6, silkShade: .8 } },
    { name: 'Flag', description: 'The picture flies in a strong wind.', params: { silkAmount: 1, silkForm: 1, silkDepth: 1, silkFolds: 4, silkSheen: .25, silkSway: 1, silkRuns: 2 } },
    { name: 'Creased Satin', description: 'A crumpled sheet that catches the light.', params: { silkAmount: 1, silkForm: 2, silkFolds: 5, silkSharp: .8, silkSheen: 1, silkDepth: .9 } }],
  Fur: [
    { name: 'Shag', description: 'Long, thick, tufted strands.', params: { furAmount: 1, furLength: 1, furFine: .1, furClump: .8, furShade: 1 } },
    { name: 'Mink', description: 'A short, dense coat with shining tips that ripples as it moves.', params: { furAmount: 1, furLength: .38, furFine: .5, furShine: 1, furWind: .8, furGusts: .9, furClump: .15, furShade: 1 } },
    { name: 'Storm Coat', description: 'Gusts comb the coat flat and let it go again.', params: { furAmount: 1, furLength: .6, furWind: 1, furGusts: 1, furComb: .3, furFine: .35, furRuns: 5 } }],
  'Oil paint': [
    { name: 'Impasto', description: 'Broad, thick strokes from a coarse brush.', params: { brushAmount: 1, brushSize: .85, brushRelief: 1, brushCoarse: 1, brushShine: .7, brushRich: .6 } },
    { name: 'Van Gogh', description: 'Long strokes that swirl round everything in the picture.', params: { brushAmount: 1, brushSize: .4, brushStretch: 1, brushLong: 1, brushRelief: .8, brushCoarse: .8, brushRich: .5 } },
    { name: 'Gallery Lamp', description: 'A lamp goes round wet paint and picks out every ridge.', params: { brushAmount: 1, brushSize: .5, brushRelief: 1, brushShine: 1, brushLong: .9, brushTurns: 1 } }],
  Threads: [
    { name: 'Chunky Knit', description: 'A jumper in big stitches.', params: { weaveAmount: 1, weaveForm: 1, weaveCount: 24, weaveFibre: .9, weaveLoose: .7 } },
    { name: 'Cross-stitch', description: 'Little crosses on bare cloth.', params: { weaveAmount: 1, weaveForm: 2, weaveCount: 36, weaveCloth: .15, weaveThick: .85, weaveShade: 1 } },
    { name: 'Lurex', description: 'Broad woven thread with a metal shine that runs across.', params: { weaveAmount: 1, weaveForm: 0, weaveCount: 34, weaveShine: 1, weaveFibre: .15, weaveShade: 1, weaveTurns: 2 } }],
  Burn: [
    { name: 'Paper Fire', description: 'Holes open all over with white-hot rims.', params: { burnAmount: .6, burnScale: 4, burnHeat: 1.6, burnAsh: .8, burnRim: .5 } },
    { name: 'Frostbite', description: 'Ice eats in from the edges.', params: { burnAmount: .55, burnForm: 1, burnFrom: 2, burnRough: .9, burnRim: .6, burnHeat: 1.4 } },
    { name: 'Acid Bath', description: 'Green acid climbs from below.', params: { burnAmount: .55, burnForm: 2, burnFrom: 3, burnScale: 7, burnRim: .6, burnHeat: 1.5 } }],
  Glitch: [
    { name: 'Hard Cuts', description: 'Wide slices thrown sideways, sixteen to the loop.', params: { joltAmount: 1, joltSlices: 1, joltBlocks: 0, joltShift: 1, joltSplit: .8, joltHits: 16 } },
    { name: 'Data Loss', description: 'Small blocks go missing or turn negative.', params: { joltAmount: 1, joltSlices: 0, joltBlocks: 1, joltSize: .2, joltInvert: .9, joltHold: .8 } },
    { name: 'Tape Rip', description: 'Long tears with stretched edges and scan lines.', params: { joltAmount: 1, joltSlices: .7, joltBlocks: .2, joltStretch: 1, joltLines: 1, joltSplit: 1, joltHits: 4, joltHold: .9 } }],
  'Bad signal': [
    { name: 'After Midnight', description: 'The picture rolls through heavy snow.', params: { aerialAmount: 1, aerialSnow: .7, aerialRoll: .7, aerialRolls: 3, aerialHum: .6, aerialColour: .6 } },
    { name: 'Ghost Station', description: 'Another channel’s ghosts, four deep, and little else.', params: { aerialAmount: 1, aerialGhost: 1, aerialGhosts: 4, aerialSnow: .08, aerialRoll: 0, aerialBend: .15, aerialSkew: .1 } },
    { name: 'Colour Killer', description: 'Rainbow bars crawl over burning colour.', params: { aerialAmount: 1, aerialRainbow: 1, aerialColour: 2, aerialHum: .5, aerialBend: .6, aerialSnow: .15, aerialRoll: 0 } }],
  'Circuit bend': [
    { name: 'Tilted Cartridge', description: 'Tiles land in the wrong place and repeat.', params: { circuitAmount: 1, circuitLines: 160, circuitSwap: .85, circuitRepeat: .9, circuitWires: .3, circuitColours: 4, circuitDeals: 16 } },
    { name: 'Crossed Wires', description: 'Whole stretches of the screen swap their colours, over and over.', params: { circuitAmount: 1, circuitWires: 0, circuitSwap: .7, circuitRepeat: 0, circuitCycle: 1, circuitColours: 8 } },
    { name: 'Handheld', description: 'A clean little console screen with big pixels.', params: { circuitAmount: 1, circuitLines: 72, circuitSwap: 0, circuitWires: 0, circuitRepeat: 0, circuitCycle: 0, circuitColours: 4, circuitGrid: .9 } }],
  Waveform: [
    { name: 'Colour Parade', description: 'Red, green and blue measured side by side.', params: { meterAmount: 1, meterForm: 1, meterLight: 1.4, meterColour: 1, meterGrid: .3 } },
    { name: 'Signal Ring', description: 'The measurement bent into a turning ring.', params: { meterAmount: 1, meterForm: 3, meterGlow: 1, meterLight: 1.3, meterInner: .45 } },
    { name: 'Mirror Wave', description: 'Light above and below a middle line, over a dim picture.', params: { meterAmount: 1, meterMirror: 1, meterGlow: 1, meterLight: 1.4, meterPicture: .25, meterGrid: 0 } }],
  Magnets: [
    { name: 'Strong Magnet', description: 'Coarse lines dragged hard towards the glass.', params: { wobbAmount: 1, wobbForce: .85, wobbLines: 70, wobbSplit: .6, wobbGlow: .8 } },
    { name: 'Sine Screen', description: 'The whole raster rolls in slow waves.', params: { wobbAmount: 1, wobbForm: 0, wobbForce: .6, wobbWaves: 2, wobbLines: 80, wobbWidth: .3, wobbGlow: .7 } },
    { name: 'Folded Raster', description: 'The screen folds over itself and burns along the crease.', params: { wobbAmount: 1, wobbForm: 3, wobbForce: .7, wobbLines: 150, wobbPile: 1, wobbGlow: .6 } }],
  Stacks: [
    { name: 'Monoliths by Water', description: 'Extrude, then Reflection.', params: { extrudeAmount: 1, extrudeDepth: .7, extrudeRib: .5, extrudeSide: 1.4, lakeAmount: 1, lakeRipple: .3, lakeLight: 1 } },
    { name: 'Flight Deck', description: 'Fly-through, then Lasers.', params: { flightAmount: 1, flightSheets: 9, flightDepth: .7, laserAmount: .8, laserCount: 14, laserSpread: .9, laserSmoke: .8, laserPicture: .7 } },
    { name: 'Bent Light', description: 'Lasers, then Black hole: the beams are dragged round it.', params: { laserAmount: 1, laserForm: 1, laserCount: 14, laserSpread: .9, laserLight: 1, laserSmoke: .9, laserWidth: 2, laserPicture: .35, sinkAmount: 1, sinkSize: .24, sinkRing: 2, sinkDisc: 1, sinkPull: 1.5 } },
    { name: 'Sunken Hills', description: 'Landscape, then Underwater.', params: { terrainAmount: 1, terrainHeight: .6, terrainSmooth: .7, waterAmount: 1, waterScale: 3, waterDeep: .4, waterTint: .8, waterBend: .5 } },
    { name: 'Halo Hall', description: 'Room, then Halo lines and Reflection.', params: { chamberAmount: 1, chamberForm: 1, chamberDepth: .7, chamberFog: .5, auraAmount: .8, auraGap: .05, auraReach: .5, auraPicture: .8, auraRuns: 3, lakeAmount: .8 } },
    { name: 'Jewel Case', description: 'Fractal mirror, then Liquid glass.', params: { refoldAmount: 1, refoldForm: 2, refoldDepth: 4, refoldLine: .5, blobAmount: 1, blobCount: 5, blobSize: .8, blobBend: 1, blobPicture: 1 } },
    { name: 'Burning Flag', description: 'Silk, then Sparks and Burn.', params: { silkAmount: 1, silkForm: 1, silkDepth: .8, burnAmount: .45, burnHeat: 1.5, sparkAmount: 1, sparkForm: 0, sparkMany: 6, sparkSize: 3, sparkWind: .8, sparkPicture: .9 } },
    { name: 'Planet over Water', description: 'Solid, then Smoke and Reflection.', params: { wrapAmount: 1, wrapSize: .85, wrapRelief: .3, wrapShine: .8, wrapBehind: .15, vapourAmount: .6, vapourPicture: 1, vapourLight: .6, lakeAmount: 1, lakeLine: .3, lakeRipple: .3, lakeLight: 1 } },
    { name: 'Pirate Broadcast', description: 'Magnets, then Glitch and Bad signal.', params: { wobbAmount: .8, wobbForce: .35, wobbLines: 140, joltAmount: 1, joltHits: 12, aerialAmount: .7, aerialSnow: .35, aerialRoll: .2 } },
    { name: 'Séance', description: 'Smoke, then Scanner.', params: { vapourAmount: 1, vapourLength: .9, vapourLight: 1.3, vapourPicture: .3, scanAmount: .85, scanForm: 2, scanCount: 2, scanTrail: .7, scanWires: .6, scanRest: .2 } }],
};
